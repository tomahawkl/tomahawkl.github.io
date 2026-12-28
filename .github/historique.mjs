// Lit un lien de partage Statshunters et écrit l'historique chiffré : 12 octets de vecteur, puis AES-GCM(gzip(JSON)).
// Ne jamais afficher le lien, la clé ni une donnée : les journaux sont publics.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { webcrypto as W } from 'node:crypto';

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
const bruts = sorties.map(s => [String(s.sport_type || s.type || s.activity_type || ''), lu(s, 'distance'), lu(s, 'total_elevation_gain', 'elevation_gain', 'total_elevation', 'elevation', 'elev_gain'), lu(s, 'moving_time', 'movingTime', 'moving', 'elapsed_time', 'duration', 'time'), String(s.start_date_local || s.date || s.start_date || '').slice(0, 7)]);
const efforts = bruts.filter(e => e[0] && e[1] > 0 && e[2] != null && e[3] > 0), dist = efforts.map(e => e[1]).sort((a, b) => a - b), enKm = dist[dist.length >> 1] < 500;
for (const e of efforts) { e[1] = +(enKm ? e[1] : e[1] / 1000).toFixed(2); e[2] = Math.round(e[2]); e[3] = Math.round(e[3]); if (!/^\d{4}-\d{2}$/.test(e[4])) e[4] = ''; }
const json = JSON.stringify({ v: 1, efforts, maj: new Date().toISOString(), n: sorties.length, lignes: [...new Set(traces.values())], carres: [...carres] });
const iv = W.getRandomValues(new Uint8Array(12)), k = await W.subtle.importKey('raw', cle, 'AES-GCM', false, ['encrypt']);
const sortie = process.argv[2];
await mkdir(dirname(sortie), { recursive: true });
await writeFile(sortie, Buffer.concat([iv, Buffer.from(await W.subtle.encrypt({ name: 'AES-GCM', iv }, k, gzipSync(json)))]));
console.log('Historique chiffré prêt.' + (efforts.length ? ' Durées et dénivelés lus.' : ` Durées ou dénivelés absents ; champs reçus : ${Object.keys(sorties[0]).join(', ')}.`));
