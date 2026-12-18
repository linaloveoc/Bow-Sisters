// Images uploaded from the site's editor.
// GET  /api/img?p=img/<name>.jpg        -> the image
// POST /api/img  (raw image body, headers: x-author-key, content-type) -> { src }
import { put, get } from '@vercel/blob';
import { randomUUID, timingSafeEqual } from 'node:crypto';

export const config = { api: { bodyParser: false } };
const ACCESS = process.env.BLOB_ACCESS === 'public' ? 'public' : 'private';
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX = 4 * 1024 * 1024;
const sameKey = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length > 0 && x.length === y.length && timingSafeEqual(x, y); };

async function readBody(req) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > MAX) throw Object.assign(new Error('too big'), { code: 413 }); chunks.push(c); }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const p = String(req.query.p || '');
      if (!/^img\/[A-Za-z0-9-]+\.(jpg|png|webp|gif)$/.test(p)) return res.status(400).end();
      const r = await get(p, { access: ACCESS });
      if (!r) return res.status(404).end();
      res.setHeader('Content-Type', r.blob?.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
      return res.end(buf);
    }
    if (req.method !== 'POST') return res.status(405).end();
    res.setHeader('Cache-Control', 'no-store');
    if (!process.env.ADMIN_KEY || !sameKey(req.headers['x-author-key'], process.env.ADMIN_KEY)) return res.status(403).json({ error: 'Wrong author key' });
    const type = String(req.headers['content-type'] || '').split(';')[0];
    if (!TYPES[type]) return res.status(400).json({ error: 'Use a JPEG, PNG, WebP or GIF image' });
    const buf = await readBody(req);
    if (!buf.length) return res.status(400).json({ error: 'The image was empty' });
    const p = `img/${randomUUID()}.${TYPES[type]}`;
    await put(p, buf, { access: ACCESS, addRandomSuffix: false, contentType: type });
    return res.json({ src: '/api/img?p=' + p });
  } catch (err) {
    if (err.code === 413) return res.status(413).json({ error: 'That image is too big (over 4 MB)' });
    console.error(err);
    return res.status(500).json({ error: 'Upload failed, please try again' });
  }
}
