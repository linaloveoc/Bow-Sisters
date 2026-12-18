// The whole archive (anime, OCs, timeline, stories with chapters) as one JSON document.
// GET  /api/archive               -> the saved archive, or the copy from the last sync if none is saved yet
// PUT  /api/archive  {key, rev, data}  -> save edits (author only). rev must match, so two open tabs can't overwrite each other.
// A sync from the Claude archive ships a new public/content/archive.json with a new "seed" value;
// once that deploys, edits saved for an older seed are replaced by the synced copy.
import { put, get } from '@vercel/blob';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';

const ACCESS = process.env.BLOB_ACCESS === 'public' ? 'public' : 'private';
const DOC = 'data/archive.json';
const MAX = 4 * 1024 * 1024;

const sameKey = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length > 0 && x.length === y.length && timingSafeEqual(x, y); };
const SEED = fileURLToPath(new URL('../public/content/archive.json', import.meta.url));
async function seed() { return JSON.parse(await readFile(SEED, 'utf8')); }
async function saved() {
  try { const r = await get(DOC, { access: ACCESS, useCache: false }); return r ? JSON.parse(await new Response(r.stream).text()) : null; }
  catch { return null; }
}
async function current() {
  const s = await seed(), d = await saved();
  return d && d.seed === s.seed ? d : { ...s, rev: 0 };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.json(await current());
    if (req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (!process.env.ADMIN_KEY || !sameKey(body.key, process.env.ADMIN_KEY)) return res.status(403).json({ error: 'Wrong author key' });
    const d = body.data;
    if (!d || !Array.isArray(d.fandoms) || !Array.isArray(d.ocs) || !Array.isArray(d.events) || !Array.isArray(d.stories)) return res.status(400).json({ error: 'That archive looks incomplete, so it wasn’t saved' });
    const cur = await current();
    if (Number(body.rev) !== Number(cur.rev || 0)) return res.status(409).json({ error: 'The archive changed somewhere else. Reload the page, then make your edit again.' });
    const next = { ...d, seed: cur.seed, rev: (cur.rev || 0) + 1, saved: new Date().toISOString() };
    const text = JSON.stringify(next);
    if (text.length > MAX) return res.status(413).json({ error: 'The archive is too big to save in one piece' });
    await put(DOC, text, { access: ACCESS, addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 });
    return res.json({ ok: true, rev: next.rev });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong, please try again' });
  }
}
