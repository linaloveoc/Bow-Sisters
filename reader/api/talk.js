// Comments and reactions for each chapter, stored in Vercel Blob.
// GET  /api/talk?ch=<chapterId>          -> { comments, reactions }
// POST /api/talk {action:"comment", ch, name, text, website}
// POST /api/talk {action:"react", ch, reader, i}   (i = reaction index, -1 removes)
// POST /api/talk {action:"delete", id, key}        (author only, key = ADMIN_KEY)
import { put, list, del, get } from '@vercel/blob';
import { timingSafeEqual } from 'node:crypto';

const ACCESS = process.env.BLOB_ACCESS === 'public' ? 'public' : 'private';
const RX = ['💝', '😭', '🔥', '😂', '😱', '⭐'];
const okId = s => typeof s === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(s);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, n);

async function listAll(prefix) {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

async function readJson(pathname) {
  const r = await get(pathname, { access: ACCESS });
  if (!r) return null;
  return JSON.parse(await new Response(r.stream).text());
}

function sameKey(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const ch = String(req.query.ch || '');
      if (!okId(ch)) return res.status(400).json({ error: 'Unknown chapter' });
      const [cs, rs] = await Promise.all([listAll(`c/${ch}/`), listAll(`r/${ch}/`)]);
      const comments = (await Promise.all(cs.map(async b => {
        try { const j = await readJson(b.pathname); return j && { id: b.pathname, name: j.name, text: j.text, at: j.at }; }
        catch { return null; }
      }))).filter(Boolean).sort((a, b) => a.at - b.at);
      const reactions = {};
      for (const b of rs) {
        const e = RX[+b.pathname.split('/')[3]];
        if (e) reactions[e] = (reactions[e] || 0) + 1;
      }
      return res.json({ comments, reactions });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    if (body.action === 'comment') {
      if (body.website) return res.json({ ok: true }); // honeypot: bots fill hidden fields
      const ch = body.ch, name = clean(body.name, 40), text = clean(body.text, 2000);
      if (!okId(ch)) return res.status(400).json({ error: 'Unknown chapter' });
      if (!name) return res.status(400).json({ error: 'Please add a name' });
      if (!text) return res.status(400).json({ error: 'Please write a comment' });
      const at = Date.now();
      const id = `c/${ch}/${at}-${Math.random().toString(36).slice(2, 10)}.json`;
      await put(id, JSON.stringify({ name, text, at }), { access: ACCESS, addRandomSuffix: false, contentType: 'application/json' });
      return res.json({ ok: true, comment: { id, name, text, at } });
    }

    if (body.action === 'react') {
      const { ch, reader } = body, i = Number(body.i);
      if (!okId(ch) || !okId(reader)) return res.status(400).json({ error: 'Bad request' });
      if (!(i === -1 || RX[i])) return res.status(400).json({ error: 'Unknown reaction' });
      const old = await listAll(`r/${ch}/${reader}/`);
      if (old.length) await del(old.map(b => b.url));
      if (i >= 0) await put(`r/${ch}/${reader}/${i}`, '1', { access: ACCESS, addRandomSuffix: false, allowOverwrite: true, contentType: 'text/plain' });
      return res.json({ ok: true });
    }

    if (body.action === 'delete') {
      if (!process.env.ADMIN_KEY || !sameKey(body.key, process.env.ADMIN_KEY)) return res.status(403).json({ error: 'Wrong author key' });
      const id = String(body.id || '');
      if (!/^c\/[A-Za-z0-9-]{1,80}\/[0-9]+-[a-z0-9]+\.json$/.test(id)) return res.status(400).json({ error: 'Bad comment id' });
      const found = await listAll(id);
      if (found.length) await del(found.map(b => b.url));
      return res.json({ ok: true });
    }

    if (body.action === 'check') {
      return res.json({ ok: !!process.env.ADMIN_KEY && sameKey(body.key, process.env.ADMIN_KEY) });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong, please try again' });
  }
}
