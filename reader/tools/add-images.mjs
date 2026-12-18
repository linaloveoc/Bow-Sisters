// Adds archive images to the site: node tools/add-images.mjs <file> [<file> ...]
// Each file is named by its archive image id (any extension, or none). Writes public/content/media/<id>.jpg (1600 px)
// and public/content/media/thumb/<id>.jpg (520 px), the same sizes as the rest of the site's media.
import sharp from 'sharp';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), M = path.join(ROOT, 'public', 'content', 'media');
for (const f of process.argv.slice(2)) {
  const id = path.basename(f).replace(/\.[^.]+$/, '');
  if (!/^[a-f0-9]{32}$/.test(id)) { console.warn('Skipped (name is not an image id):', f); continue; }
  const img = sharp(f, { failOn: 'none', limitInputPixels: false }).rotate();
  await img.clone().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 82, progressive: true }).toFile(path.join(M, id + '.jpg'));
  await img.clone().resize(520, 520, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 78, progressive: true }).toFile(path.join(M, 'thumb', id + '.jpg'));
  console.log('Added', id);
}
