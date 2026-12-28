// Adds archive images to the site: node tools/add-images.mjs <file> [<file> ...]
// Each file is named by its archive image id (any extension, or none). Writes public/content/media/<id>.jpg (1600 px)
// Run archive-sync.mjs first: it says which pictures belong to locked parts. Those are only written encrypted, to
// public/content/locked/.
// Public ones: public/content/media/thumb/<id>.jpg (520 px), the same sizes as the rest of the site's media.
import sharp from 'sharp';
import path from 'node:path';
import os from 'node:os';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { seal } from './seal.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), M = path.join(ROOT, 'public', 'content', 'media');
const L = path.join(ROOT, 'public', 'content', 'locked');
let plan;
try { plan = JSON.parse(readFileSync(path.join(os.tmpdir(), 'bow-sisters-image-plan.json'), 'utf8')); }
catch { console.error('Run tools/archive-sync.mjs first. Nothing was added.'); process.exit(2); }
for (const f of process.argv.slice(2)) {
  const id = path.basename(f).replace(/\.[^.]+$/, '');
  if (!/^[a-f0-9]{32}$/.test(id)) { console.warn('Skipped (name is not an image id):', f); continue; }
  const p = plan[id];
  if (!p) { console.warn('Skipped (the archive does not use it):', id); continue; }
  const img = sharp(f, { failOn: 'none', limitInputPixels: false }).rotate();
  const big = await img.clone().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 82, progressive: true }).toBuffer();
  if (p.enc.length) mkdirSync(L, { recursive: true });
  for (const [n, k] of p.enc) writeFileSync(path.join(L, 'i-' + n + '.bin'), seal(Buffer.from(k, 'hex'), big));
  if (!p.pub) { console.log('Added (locked)', id); continue; }
  writeFileSync(path.join(M, id + '.jpg'), big);
  await img.clone().resize(520, 520, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 78, progressive: true }).toFile(path.join(M, 'thumb', id + '.jpg'));
  console.log('Added', id);
}
try { execFileSync('git', ['add', '-A', '--', 'public/content'], { cwd: ROOT, stdio: 'ignore' }); } catch {}
