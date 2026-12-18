// Builds the reader site from the original Bow-Sisters page in the folder above.
// Runs on every Vercel deploy, so whatever is added to ../index.html or to the
// image files next to it shows up on the new site automatically.
//
// Output:
//   public/art/<name>.jpg and public/art/thumb/<name>.jpg   web-sized copies of every image
//   public/content/classic.json                              the original page's sections + extra art
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.resolve(import.meta.dirname, 'public');
const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;
const slug = f => path.basename(f).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const title = s => s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

async function findImages() {
  const found = new Map(); // slug -> source path
  for (const dir of [ROOT, path.join(ROOT, 'assets'), path.join(ROOT, 'assets', 'images'), path.join(ROOT, 'images')]) {
    if (!existsSync(dir)) continue;
    for (const f of await readdir(dir)) if (IMG.test(f)) { const s = slug(f); if (!found.has(s)) found.set(s, path.join(dir, f)); }
  }
  return found;
}

async function makeImages(images) {
  await rm(path.join(OUT, 'art'), { recursive: true, force: true });
  await mkdir(path.join(OUT, 'art', 'thumb'), { recursive: true });
  for (const [s, src] of images) {
    try {
      const img = sharp(src, { failOn: 'none' }).rotate();
      await img.clone().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, progressive: true }).toFile(path.join(OUT, 'art', s + '.jpg'));
      await img.clone().resize(640, 640, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78, progressive: true }).toFile(path.join(OUT, 'art', 'thumb', s + '.jpg'));
    } catch (err) { console.warn('Skipped image', src, err.message); images.delete(s); }
  }
}

// keep the page's own markup, but never scripts, styles, frames, forms or event handlers
function clean(node) {
  node.querySelectorAll('script,style,iframe,object,embed,form,input,button,select,textarea,link,meta').forEach(n => n.remove());
  node.querySelectorAll('*').forEach(el => {
    for (const a of Object.keys(el.attributes)) {
      const v = el.getAttribute(a) || '';
      if (/^on/i.test(a) || (/^(href|src)$/i.test(a) && /^\s*(javascript|data|vbscript):/i.test(v))) el.removeAttribute(a);
    }
  });
}

// The Claude archive sends its content through the GitHub connector as attached files, which GitHub stores as base64 text:
//   archive-in/archive.txt   base64 of {seed, data}: the whole archive, joined into public/content/archive.json
//   media-in/<imageId>.b64   base64 of one JPEG, one file per new picture (older updates may hold media-in/<seed>.txt bundles)
const unb64 = async f => Buffer.from((await readFile(f, 'utf8')).replace(/\s+/g, ''), 'base64').toString('utf8');

async function archiveText() {
  const F = path.resolve(import.meta.dirname, 'archive-in', 'archive.txt');
  if (!existsSync(F)) return;
  try {
    const { seed, data } = JSON.parse(await unb64(F));
    if (!data || !Array.isArray(data.fandoms) || !Array.isArray(data.ocs) || !Array.isArray(data.events) || !Array.isArray(data.stories)) throw new Error('incomplete archive');
    await writeFile(path.join(OUT, 'content', 'archive.json'), JSON.stringify({ seed: String(seed), rev: 0, ...data }));
    console.log(`Archive from the Claude archive: ${data.stories.length} stories, ${data.ocs.length} OCs (seed ${seed})`);
  } catch (err) { console.warn('Kept the previous archive.json:', err.message); }
}

async function archiveImages() {
  const IN = path.resolve(import.meta.dirname, 'media-in'), MEDIA = path.join(OUT, 'content', 'media');
  if (!existsSync(IN)) return;
  await mkdir(path.join(MEDIA, 'thumb'), { recursive: true });
  let n = 0;
  for (const f of (await readdir(IN)).filter(f => /\.(txt|b64)$/.test(f)).sort()) {
    let pics; try { pics = f.endsWith('.b64') ? { [f.slice(0, -4)]: (await readFile(path.join(IN, f), 'utf8')).replace(/\s+/g, '') } : JSON.parse(await unb64(path.join(IN, f))); } catch (err) { console.warn('Skipped picture file', f, err.message); continue; }
    for (const [id, b64] of Object.entries(pics)) {
      if (!/^[a-f0-9]{32}$/.test(id)) continue;
      try {
        const img = sharp(Buffer.from(b64, 'base64'), { failOn: 'none' }).rotate();
        await img.clone().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, progressive: true }).toFile(path.join(MEDIA, id + '.jpg'));
        await img.clone().resize(520, 520, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78, progressive: true }).toFile(path.join(MEDIA, 'thumb', id + '.jpg'));
        n++;
      } catch (err) { console.warn('Skipped picture', id, err.message); }
    }
  }
  console.log(`Archive pictures: ${n}`);
}

async function main() {
  await archiveText();
  await archiveImages();
  const images = await findImages();
  await makeImages(images);
  const used = new Set();
  let html = '';
  try { html = await readFile(path.join(ROOT, 'index.html'), 'utf8'); } catch { console.warn('No ../index.html found'); }
  const doc = parse(html);
  const nav = (doc.querySelectorAll('header nav .links a, header nav a:not(.brand)')).map(a => ({ href: a.getAttribute('href') || '', text: a.text.trim() }))
    .filter(l => /^#[A-Za-z][\w-]*$/.test(l.href) && l.text);
  const hero = doc.querySelector('.hero-copy');
  const main = doc.querySelector('main') || doc.querySelector('body');
  const parts = [hero, main].filter(Boolean);
  for (const p of parts) {
    clean(p);
    p.querySelectorAll('img').forEach(img => {
      const s = slug(img.getAttribute('src') || '');
      if (images.has(s)) { used.add(s); img.setAttribute('src', `/art/thumb/${s}.jpg`); img.setAttribute('data-full', `/art/${s}.jpg`); img.setAttribute('loading', 'lazy'); }
      else img.remove();
    });
    // background art set on the old hero by class (e.g. .hero-art) has no file link, so it is dropped
  }
  const intro = hero ? hero.innerHTML.trim() : '';
  const body = main ? main.innerHTML.trim() : '';
  // every image that the page doesn't show yet, grouped by the start of its file name
  const groups = {};
  for (const s of [...images.keys()].sort()) {
    if (used.has(s)) continue;
    const who = s.startsWith('katsulina') ? 'KatsuLina' : s.startsWith('lina') ? 'Lina Senju' : s.startsWith('sumire') ? 'Sumire Kanzaki' : 'More art';
    const name = s.replace(/^(katsulina|lina|sumire)-?/, '') || s;
    (groups[who] ||= []).push({ full: `/art/${s}.jpg`, thumb: `/art/thumb/${s}.jpg`, caption: title(name) });
  }
  const extra = Object.entries(groups).map(([name, items]) => ({ name, items }));
  await mkdir(path.join(OUT, 'content'), { recursive: true });
  await writeFile(path.join(OUT, 'content', 'classic.json'), JSON.stringify({ built: new Date().toISOString(), nav, intro, body, extra }));
  console.log(`Built from original site: ${images.size} images (${used.size} on the page, ${images.size - used.size} extra), ${nav.length} nav links`);
}
main().catch(err => { console.error(err); process.exit(1); });
